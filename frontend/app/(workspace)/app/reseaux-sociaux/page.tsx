"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  disconnectTelegramAccount,
  getTelegramAccounts,
  startTelegramLogin,
  verifyTelegramLogin,
  verifyTelegramTwoFactor,
  type TelegramAccount,
} from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import { Clock3, Link2, LoaderCircle, Send, Unplug } from "lucide-react";
import { useCallback, useEffect, useState } from "react";

type LoginStep = "phone" | "code" | "password";
const emptyForm = { displayName: "", phoneNumber: "", code: "", password: "" };

function accountLabel(account: TelegramAccount) {
  return account.displayName || account.phoneNumber;
}

export default function ReseauxSociauxPage() {
  const { authRole, authLoading } = useCrm();
  const [accounts, setAccounts] = useState<TelegramAccount[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [dialogOpen, setDialogOpen] = useState(false);
  const [step, setStep] = useState<LoginStep>("phone");
  const [form, setForm] = useState(emptyForm);
  const [delivery, setDelivery] = useState<"sms" | "telegram" | "email">("sms");
  const [submitting, setSubmitting] = useState(false);
  const [disconnectingId, setDisconnectingId] = useState<string | null>(null);

  const loadAccounts = useCallback(async () => {
    setLoading(true);
    try {
      setAccounts(await getTelegramAccounts());
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Impossible de charger les comptes Telegram.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authLoading || (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN"))
      return;
    void Promise.resolve().then(loadAccounts);
  }, [authLoading, authRole, loadAccounts]);

  function resetDialog() {
    setStep("phone");
    setForm(emptyForm);
    setDelivery("sms");
    setError("");
  }

  function setField(field: keyof typeof emptyForm, value: string) {
    setForm((current) => ({ ...current, [field]: value }));
  }

  async function sendCode() {
    setError("");
    if (!/^\+[1-9]\d{7,14}$/.test(form.phoneNumber)) {
      setError(
        "Saisissez un numéro au format international, par exemple +261XXXXXXXXX.",
      );
      return;
    }
    setSubmitting(true);
    try {
      const result = await startTelegramLogin({
        phoneNumber: form.phoneNumber,
        displayName: form.displayName.trim() || undefined,
      });
      setDelivery(result.delivery);
      setStep("code");
      setNotice("Code de connexion Telegram envoyé.");
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Envoi du code impossible.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function finishConnection() {
    setDialogOpen(false);
    resetDialog();
    setNotice("Le compte Telegram est maintenant connecté.");
    await loadAccounts();
  }

  async function validateCode() {
    setError("");
    if (!form.code.trim()) {
      setError("Saisissez le code reçu.");
      return;
    }
    setSubmitting(true);
    try {
      const result = await verifyTelegramLogin({
        phoneNumber: form.phoneNumber,
        code: form.code.trim(),
        ...(delivery === "email" ? { emailCode: form.code.trim() } : {}),
      });
      if (result.requiresPassword) {
        setStep("password");
      } else {
        await finishConnection();
      }
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Code de connexion invalide.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function validatePassword() {
    setError("");
    if (!form.password) {
      setError("Saisissez le mot de passe de validation en deux étapes.");
      return;
    }
    setSubmitting(true);
    try {
      await verifyTelegramTwoFactor({
        phoneNumber: form.phoneNumber,
        password: form.password,
      });
      await finishConnection();
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Mot de passe incorrect.",
      );
    } finally {
      setSubmitting(false);
    }
  }

  async function disconnect(account: TelegramAccount) {
    if (!window.confirm(`Déconnecter ${accountLabel(account)} de Telegram ?`))
      return;
    setError("");
    setDisconnectingId(account.id);
    try {
      await disconnectTelegramAccount(account.id);
      setAccounts((current) =>
        current.filter((item) => item.id !== account.id),
      );
      setNotice("Le compte Telegram a été déconnecté.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Déconnexion impossible.",
      );
    } finally {
      setDisconnectingId(null);
    }
  }

  if (authLoading) return null;
  if (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN")
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );

  return (
    <div>
      <PageHead
        title="Réseaux sociaux"
        sub="Gérez les comptes connectés à l’agence"
      />
      <div className="space-y-8 p-6 md:p-8">
        {notice && (
          <p
            className="border-l-2 border-primary px-4 py-2.5 text-sm"
            role="status"
          >
            {notice}
          </p>
        )}
        {error && (
          <p
            className="border-l-2 border-destructive px-4 py-2.5 text-sm text-destructive"
            role="alert"
          >
            {error}
          </p>
        )}
        <section aria-label="Comptes Telegram">
          <div className="mb-4 flex flex-wrap items-end justify-between gap-4 border-b pb-4">
            <div>
              <h2 className="text-sm font-semibold uppercase tracking-wide">
                Telegram
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Connectez un ou plusieurs comptes Telegram professionnels.
              </p>
            </div>
            <Button
              type="button"
              onClick={() => {
                resetDialog();
                setDialogOpen(true);
              }}
            >
              <Link2 className="mr-2 h-4 w-4" /> Ajouter un compte
            </Button>
          </div>
          {loading ? (
            <div className="flex items-center gap-2 py-8 text-sm text-muted-foreground">
              <LoaderCircle className="h-4 w-4 animate-spin" /> Chargement des
              comptes…
            </div>
          ) : accounts.length === 0 ? (
            <div className="border border-dashed p-8 text-center">
              <Send
                className="mx-auto h-7 w-7 text-sky-500"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm font-medium">
                Aucun compte Telegram connecté
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                Ajoutez un compte pour démarrer la connexion sécurisée.
              </p>
            </div>
          ) : (
            <div className="grid gap-3 md:grid-cols-2">
              {accounts.map((account) => (
                <article
                  key={account.id}
                  className="flex min-w-0 items-center gap-4 border p-4"
                >
                  <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-lg bg-sky-500/10 text-sky-600">
                    <Send className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h3 className="truncate font-semibold">
                        {accountLabel(account)}
                      </h3>
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500"
                        aria-label="Connecté"
                      />
                    </div>
                    <p className="truncate text-sm text-muted-foreground">
                      {account.phoneNumber}
                    </p>
                    <p className="mt-1 flex items-center gap-1 text-[11px] text-muted-foreground">
                      <Clock3 className="h-3 w-3" /> Connecté le{" "}
                      {new Intl.DateTimeFormat("fr-FR", {
                        dateStyle: "medium",
                      }).format(new Date(account.createdAt))}
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={disconnectingId === account.id}
                    onClick={() => void disconnect(account)}
                  >
                    {disconnectingId === account.id ? (
                      <LoaderCircle className="h-4 w-4 animate-spin" />
                    ) : (
                      <>
                        <Unplug className="mr-2 h-4 w-4" /> Déconnecter
                      </>
                    )}
                  </Button>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
      <Dialog
        open={dialogOpen}
        onOpenChange={(open) => {
          setDialogOpen(open);
          if (!open) resetDialog();
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Connecter un compte Telegram</DialogTitle>
            <DialogDescription>
              {step === "phone" &&
                "Saisissez le numéro du compte à connecter. Telegram enverra un code de confirmation."}
              {step === "code" &&
                `Saisissez le code envoyé par ${delivery === "telegram" ? "Telegram" : delivery === "email" ? "e-mail" : "SMS"}.`}
              {step === "password" &&
                "Ce compte utilise la validation en deux étapes. Saisissez son mot de passe Telegram."}
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-4 py-2">
            {step === "phone" && (
              <>
                <div className="space-y-2">
                  <Label htmlFor="telegram-name">
                    Nom affiché{" "}
                    <span className="text-muted-foreground">(facultatif)</span>
                  </Label>
                  <Input
                    id="telegram-name"
                    value={form.displayName}
                    maxLength={80}
                    onChange={(event) =>
                      setField("displayName", event.target.value)
                    }
                    placeholder="Ex. Support France"
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="telegram-phone">Numéro Telegram</Label>
                  <Input
                    id="telegram-phone"
                    value={form.phoneNumber}
                    onChange={(event) =>
                      setField("phoneNumber", event.target.value)
                    }
                    placeholder="+261XXXXXXXXX"
                    inputMode="tel"
                    autoComplete="tel"
                  />
                </div>
              </>
            )}
            {step === "code" && (
              <div className="space-y-2">
                <Label htmlFor="telegram-code">Code de confirmation</Label>
                <Input
                  id="telegram-code"
                  value={form.code}
                  onChange={(event) => setField("code", event.target.value)}
                  placeholder="12345"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  autoFocus
                />
              </div>
            )}
            {step === "password" && (
              <div className="space-y-2">
                <Label htmlFor="telegram-password">Mot de passe 2FA</Label>
                <Input
                  id="telegram-password"
                  value={form.password}
                  onChange={(event) => setField("password", event.target.value)}
                  type="password"
                  autoComplete="current-password"
                  autoFocus
                />
              </div>
            )}
          </div>
          <DialogFooter>
            {step === "code" && (
              <Button
                type="button"
                variant="ghost"
                disabled={submitting}
                onClick={() => setStep("phone")}
              >
                Modifier le numéro
              </Button>
            )}
            <Button
              type="button"
              disabled={submitting}
              onClick={() =>
                void (step === "phone"
                  ? sendCode()
                  : step === "code"
                    ? validateCode()
                    : validatePassword())
              }
            >
              {submitting && (
                <LoaderCircle className="mr-2 h-4 w-4 animate-spin" />
              )}
              {step === "phone"
                ? "Envoyer le code"
                : step === "code"
                  ? "Vérifier le code"
                  : "Connecter le compte"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
