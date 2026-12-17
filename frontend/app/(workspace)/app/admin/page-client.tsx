"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createUser,
  deleteUser,
  getUsers,
  resetUserPassword,
  updateUser,
  updateUserStatus,
  type AccountRole,
  type ManagedUser,
} from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import { Trash2 } from "lucide-react";
import { useEffect, useState, type FormEvent } from "react";

const STAFF_ROLES: AccountRole[] = ["MANAGER", "CHATTEUR", "VIRTUAL_ASSISTANT"];

const ROLE_LABELS: Record<AccountRole, string> = {
  SUPER_ADMIN: "Super admin",
  ADMIN: "Admin",
  MANAGER: "Manager",
  CHATTEUR: "Chatteur",
  VIRTUAL_ASSISTANT: "VA",
};

export default function AdminPage() {
  const { authRole, authLoading } = useCrm();
  const [accounts, setAccounts] = useState<ManagedUser[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [temporaryPassword, setTemporaryPassword] = useState("");
  const [deletingId, setDeletingId] = useState("");
  const [username, setUsername] = useState("");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [role, setRole] = useState<AccountRole>("CHATTEUR");

  useEffect(() => {
    if (authLoading || (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN"))
      return;
    let active = true;
    void getUsers()
      .then((users) => {
        if (active) setAccounts(users);
      })
      .catch((failure: unknown) => {
        if (active)
          setError(
            failure instanceof Error
              ? failure.message
              : "Impossible de charger les comptes.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [authLoading, authRole]);

  if (authLoading) return null;
  if (authRole !== "ADMIN" && authRole !== "SUPER_ADMIN") {
    return (
      <p className="p-8 text-muted-foreground">Réservé aux administrateurs.</p>
    );
  }

  const roleOptions =
    authRole === "SUPER_ADMIN"
      ? (["ADMIN", ...STAFF_ROLES] as AccountRole[])
      : STAFF_ROLES;

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setError("");
    setNotice("");
    try {
      const created = await createUser({
        username,
        name: name || undefined,
        email: email || undefined,
        password,
        role: role as Exclude<AccountRole, "SUPER_ADMIN">,
      });
      setAccounts((current) => [created, ...current]);
      setUsername("");
      setName("");
      setEmail("");
      setPassword("");
      setRole("CHATTEUR");
      setNotice("Le compte a été créé.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Création impossible.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function changeRole(user: ManagedUser, nextRole: AccountRole) {
    setError("");
    try {
      const updated = await updateUser(user.id, { role: nextRole });
      setAccounts((current) =>
        current.map((account) => (account.id === user.id ? updated : account)),
      );
      setNotice("Le rôle a été modifié.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Modification impossible.",
      );
    }
  }

  async function toggleStatus(user: ManagedUser) {
    setError("");
    try {
      const updated = await updateUserStatus(user.id, !user.isActive);
      setAccounts((current) =>
        current.map((account) => (account.id === user.id ? updated : account)),
      );
      setNotice(
        updated.isActive ? "Le compte est actif." : "Le compte est désactivé.",
      );
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Modification impossible.",
      );
    }
  }

  async function resetPassword(user: ManagedUser) {
    setError("");
    setTemporaryPassword("");
    try {
      const result = await resetUserPassword(user.id);
      setTemporaryPassword(result.temporaryPassword);
      setNotice(
        `Mot de passe temporaire généré pour ${user.name ?? user.email ?? "ce compte"}.`,
      );
      setAccounts((current) =>
        current.map((account) =>
          account.id === user.id
            ? { ...account, forcePasswordChange: true }
            : account,
        ),
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Réinitialisation impossible.",
      );
    }
  }

  async function removeUser(user: ManagedUser) {
    const label = user.name || user.username;
    if (!window.confirm(`Supprimer définitivement le compte de ${label} ?`)) {
      return;
    }
    setError("");
    setDeletingId(user.id);
    try {
      await deleteUser(user.id);
      setAccounts((current) =>
        current.filter((account) => account.id !== user.id),
      );
      setNotice("Le compte a été supprimé.");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Suppression impossible.",
      );
    } finally {
      setDeletingId("");
    }
  }

  return (
    <div>
      <PageHead title="Administration" sub="Comptes et accès de l’agence" />
      <div className="space-y-8 p-6 md:p-8">
        {(error || notice) && (
          <div
            className={`flex flex-wrap items-center justify-between gap-3 border-l-2 px-4 py-3 text-sm ${error ? "border-destructive text-destructive" : "border-primary text-foreground"}`}
            role={error ? "alert" : "status"}
          >
            <span>{error || notice}</span>
            {temporaryPassword && (
              <code className="select-all rounded border bg-muted px-3 py-2 font-mono text-foreground">
                {temporaryPassword}
              </code>
            )}
          </div>
        )}

        <section className="border-b pb-8">
          <h2 className="mb-4 text-sm font-semibold uppercase tracking-wide">
            Créer un compte
          </h2>
          <form
            onSubmit={handleCreate}
            className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3"
          >
            <label className="space-y-1.5 text-sm">
              <span>Identifiant</span>
              <Input
                required
                minLength={3}
                maxLength={32}
                pattern="[a-zA-Z0-9_]{3,32}"
                autoComplete="username"
                value={username}
                onChange={(event) => setUsername(event.target.value)}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span>Nom affiché</span>
              <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span>E-mail</span>
              <Input
                type="email"
                autoComplete="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span>Mot de passe initial</span>
              <Input
                required
                type="password"
                minLength={12}
                autoComplete="new-password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
              />
            </label>
            <label className="space-y-1.5 text-sm">
              <span>Rôle</span>
              <select
                className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm"
                value={role}
                onChange={(event) => setRole(event.target.value as AccountRole)}
              >
                {roleOptions.map((option) => (
                  <option key={option} value={option}>
                    {ROLE_LABELS[option]}
                  </option>
                ))}
              </select>
            </label>
            <div className="flex items-end">
              <Button type="submit" disabled={saving}>
                {saving ? "Création…" : "Créer le compte"}
              </Button>
            </div>
          </form>
        </section>

        <section>
          <div className="mb-4 flex items-baseline justify-between gap-4">
            <h2 className="text-sm font-semibold uppercase tracking-wide">
              Comptes existants
            </h2>
            <span className="text-xs text-muted-foreground">
              {accounts.length} compte{accounts.length > 1 ? "s" : ""}
            </span>
          </div>
          {loading ? (
            <p className="py-8 text-sm text-muted-foreground">
              Chargement des comptes…
            </p>
          ) : accounts.length === 0 ? (
            <p className="py-8 text-sm text-muted-foreground">
              Aucun compte trouvé.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-190 border-collapse text-left text-sm">
                <thead>
                  <tr className="border-b text-xs text-muted-foreground">
                    <th className="px-3 py-3 font-medium">Membre</th>
                    <th className="px-3 py-3 font-medium">Rôle</th>
                    <th className="px-3 py-3 font-medium">Statut</th>
                    <th className="px-3 py-3 font-medium">Accès</th>
                    <th className="px-3 py-3 text-right font-medium">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {accounts.map((user) => {
                    const protectedAdmin =
                      user.role === "ADMIN" && authRole !== "SUPER_ADMIN";
                    const options =
                      authRole === "SUPER_ADMIN"
                        ? (["ADMIN", ...STAFF_ROLES] as AccountRole[])
                        : STAFF_ROLES;
                    return (
                      <tr key={user.id} className="border-b last:border-0">
                        <td className="px-3 py-4">
                          <p className="font-medium">
                            {user.name || "Sans nom"}
                          </p>
                          <p className="mt-0.5 text-xs text-muted-foreground">
                            {user.email ||
                              user.username ||
                              "E-mail non renseigné"}
                          </p>
                        </td>
                        <td className="px-3 py-4">
                          <select
                            aria-label={`Rôle de ${user.name || user.email || "l’utilisateur"}`}
                            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
                            value={user.role}
                            disabled={
                              user.role === "SUPER_ADMIN" || protectedAdmin
                            }
                            onChange={(event) =>
                              void changeRole(
                                user,
                                event.target.value as AccountRole,
                              )
                            }
                          >
                            {user.role === "SUPER_ADMIN" && (
                              <option value="SUPER_ADMIN">Super admin</option>
                            )}
                            {options.map((option) => (
                              <option key={option} value={option}>
                                {ROLE_LABELS[option]}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td className="px-3 py-4">
                          <span
                            className={
                              user.isActive
                                ? "text-emerald-600"
                                : "text-muted-foreground"
                            }
                          >
                            {user.isActive ? "Actif" : "Désactivé"}
                          </span>
                        </td>
                        <td className="px-3 py-4 text-xs text-muted-foreground">
                          {user.forcePasswordChange
                            ? "Mot de passe à changer"
                            : "À jour"}
                        </td>
                        <td className="px-3 py-4">
                          <div className="flex justify-end gap-2">
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              disabled={
                                user.role === "SUPER_ADMIN" || protectedAdmin
                              }
                              onClick={() => void toggleStatus(user)}
                            >
                              {user.isActive ? "Désactiver" : "Activer"}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              disabled={
                                user.role === "SUPER_ADMIN" || protectedAdmin
                              }
                              onClick={() => void resetPassword(user)}
                            >
                              Réinitialiser
                            </Button>
                            <Button
                              type="button"
                              size="icon"
                              variant="ghost"
                              aria-label={`Supprimer le compte de ${user.name || user.username}`}
                              disabled={
                                user.role === "SUPER_ADMIN" ||
                                protectedAdmin ||
                                deletingId === user.id
                              }
                              onClick={() => void removeUser(user)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
