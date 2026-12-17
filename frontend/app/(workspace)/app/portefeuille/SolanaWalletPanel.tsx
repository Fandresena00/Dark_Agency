"use client";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { PAYOUT_CONFIG } from "@/lib/payout-config";
import { cn } from "@/lib/utils";
import { walletDate } from "@/lib/wallet";
import { ArrowUpRight, Check, CircleAlert, Wallet } from "lucide-react";
import { useState } from "react";

type Currency = (typeof PAYOUT_CONFIG.currencies)[number];

// Adresse Solana = 32 à 44 caractères en base58.
const SOLANA_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const usd = (n: number) =>
  n.toLocaleString("fr-FR", { style: "currency", currency: "USD" });

export function SolanaWalletPanel({
  availableUsd,
  editable,
  savedAddress,
  savedCurrency,
  savedAutoWithdraw,
  nextPaymentAt,
  onSave,
  onWithdraw,
}: {
  availableUsd: number;
  editable: boolean;
  savedAddress?: string | undefined;
  savedCurrency?: Currency | undefined;
  savedAutoWithdraw?: boolean | undefined;
  nextPaymentAt: number;
  onSave: (
    address: string,
    currency: Currency,
    autoWithdraw?: boolean,
  ) => Promise<void>;
  onWithdraw: (amountUsd: number, currency: Currency) => Promise<void>;
}) {
  const min = PAYOUT_CONFIG.minWithdrawalUsd;
  const [currency, setCurrency] = useState<Currency>(savedCurrency ?? "USDC");
  const [address, setAddress] = useState(savedAddress ?? "");
  const [amount, setAmount] = useState("");
  const [auto, setAuto] = useState(savedAutoWithdraw ?? false);
  const [done, setDone] = useState<"saved" | "withdrawn">();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const trimmed = address.trim();
  const addressValid = SOLANA_ADDRESS.test(trimmed);
  const dirty =
    trimmed !== (savedAddress ?? "") || currency !== (savedCurrency ?? "USDC");
  const requested =
    amount === "" ? availableUsd : Number(amount.replace(",", "."));
  const amountOk =
    Number.isFinite(requested) &&
    requested >= min &&
    requested <= availableUsd + 0.005;

  const blocker = !editable
    ? "Seule la personne concernée peut retirer ses gains."
    : !savedAddress
      ? "Enregistre une adresse Solana pour pouvoir retirer."
      : availableUsd < min
        ? `Retrait minimum : ${usd(min)}. Il te manque ${usd(min - availableUsd)}.`
        : !amountOk
          ? `Montant entre ${usd(min)} et ${usd(availableUsd)}.`
          : null;

  return (
    <section
      aria-labelledby="solana-title"
      className="rounded-2xl border bg-card p-6"
    >
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2
          id="solana-title"
          className="font-display flex items-center gap-2 text-sm font-bold tracking-wide"
        >
          <Wallet className="size-4 text-primary" />
          Wallet crypto · Solana
        </h2>
        <span className="text-xs text-muted-foreground">
          Versement chaque lundi · heure de Paris
        </span>
      </div>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <span className="text-xs font-semibold text-muted-foreground uppercase">
          Versement en
        </span>
        <div
          role="group"
          aria-label="Devise de versement"
          className="flex gap-2"
        >
          {PAYOUT_CONFIG.currencies.map((value) => (
            <Button
              key={value}
              size="sm"
              variant={currency === value ? "default" : "secondary"}
              aria-pressed={currency === value}
              disabled={!editable}
              onClick={() => setCurrency(value)}
            >
              {value}
            </Button>
          ))}
        </div>
      </div>

      <label
        htmlFor="solana-address"
        className="mb-2 block text-sm text-muted-foreground"
      >
        Adresse du portefeuille
      </label>
      <div className="flex gap-2">
        <Input
          id="solana-address"
          value={address}
          onChange={(e) => {
            setAddress(e.target.value);
            setDone(undefined);
          }}
          readOnly={!editable}
          placeholder={
            editable ? "Adresse publique Solana" : "Aucune adresse enregistrée"
          }
          autoComplete="off"
          spellCheck={false}
          aria-invalid={Boolean(trimmed) && !addressValid}
          className="h-11 bg-background/60 font-mono text-xs"
        />
        {editable && (
          <Button
            className="h-11"
            disabled={!addressValid || !dirty || saving}
            onClick={async () => {
              setSaving(true);
              setError("");
              try {
                await onSave(trimmed, currency, auto);
                setDone("saved");
              } catch (failure) {
                setError(
                  failure instanceof Error
                    ? failure.message
                    : "Enregistrement impossible.",
                );
              } finally {
                setSaving(false);
              }
            }}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </Button>
        )}
      </div>
      <p
        className={cn(
          "mt-2 flex items-center gap-2 text-xs",
          trimmed && !addressValid
            ? "text-destructive"
            : "text-muted-foreground",
        )}
      >
        {done === "saved" ? (
          <Check className="size-4 shrink-0 text-emerald-400" />
        ) : (
          <CircleAlert className="size-4 shrink-0" />
        )}
        {done === "saved"
          ? "Adresse enregistrée."
          : trimmed && !addressValid
            ? "Adresse invalide : 32 à 44 caractères (base58)."
            : savedAddress
              ? "Les versements partent vers cette adresse."
              : "Aucune adresse enregistrée."}
      </p>
      {error && (
        <p role="alert" className="mt-2 text-xs text-destructive">
          {error}
        </p>
      )}

      <div className="mt-6 border-t pt-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="text-xs text-muted-foreground">À retirer</p>
            <p className="font-display text-2xl font-bold tabular-nums">
              {usd(availableUsd)}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              Minimum {usd(min)} · en {currency}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <div className="relative">
              <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground">
                $
              </span>
              <Input
                value={amount}
                onChange={(e) => {
                  setAmount(e.target.value);
                  setDone(undefined);
                }}
                inputMode="decimal"
                placeholder={availableUsd.toFixed(2)}
                aria-label="Montant à retirer en dollars"
                disabled={!editable || availableUsd < min}
                className="h-11 w-32 bg-background/60 pl-7 text-right tabular-nums"
              />
            </div>
            <Button
              className="h-11"
              title={blocker ?? undefined}
              disabled={blocker !== null || saving}
              onClick={async () => {
                setSaving(true);
                setError("");
                try {
                  await onWithdraw(Math.round(requested * 100) / 100, currency);
                  setAmount("");
                  setDone("withdrawn");
                } catch (failure) {
                  setError(
                    failure instanceof Error
                      ? failure.message
                      : "Demande de retrait impossible.",
                  );
                } finally {
                  setSaving(false);
                }
              }}
            >
              <ArrowUpRight />
              Retirer
            </Button>
          </div>
        </div>
        <p className="mt-3 flex items-center gap-2 text-xs text-muted-foreground">
          {done === "withdrawn" ? (
            <>
              <Check className="size-4 shrink-0 text-emerald-400" />
              Demande enregistrée : versement le{" "}
              {walletDate(nextPaymentAt, {
                weekday: "long",
                day: "numeric",
                month: "long",
              })}
              .
            </>
          ) : (
            <>
              <CircleAlert className="size-4 shrink-0" />
              {blocker ??
                `Le versement est traité le ${walletDate(nextPaymentAt, { weekday: "long", day: "numeric", month: "long" })}.`}
            </>
          )}
        </p>
      </div>

      <div className="mt-6 flex items-center justify-between gap-4 border-t pt-6">
        <div>
          <label htmlFor="solana-auto" className="font-semibold">
            Retrait automatique
          </label>
          <p
            id="solana-auto-description"
            className="mt-1 text-sm text-muted-foreground"
          >
            Chaque lundi, si le solde atteint {usd(min)}
          </p>
        </div>
        <Switch
          id="solana-auto"
          checked={auto}
          onCheckedChange={async (checked) => {
            setSaving(true);
            setError("");
            try {
              await onSave(trimmed, currency, checked);
              setAuto(checked);
            } catch (failure) {
              setError(
                failure instanceof Error
                  ? failure.message
                  : "Modification impossible.",
              );
            } finally {
              setSaving(false);
            }
          }}
          disabled={!editable || !savedAddress || saving}
          aria-describedby="solana-auto-description"
        />
      </div>
    </section>
  );
}
