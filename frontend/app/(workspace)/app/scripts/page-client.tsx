"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import { createWorkspaceScript, deleteWorkspaceScript } from "@/lib/auth";
import { useCrm } from "@/lib/crm-store";
import {
  canManageScript,
  isGlobalScript,
  scriptsForViewer,
} from "@/lib/scripts";
import { cn } from "@/lib/utils";
import { Check, Copy, Globe, Lock, Search, Trash2 } from "lucide-react";
import { useState, type FormEvent } from "react";

type Tab = "all" | "global" | "personal";

const field =
  "w-full rounded-lg border bg-background/60 px-3 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60";

export default function ScriptsPage() {
  const { scripts, members, me, set } = useCrm();
  const canCreateGlobal = me?.role === "admin";

  const [tab, setTab] = useState<Tab>("all");
  const [query, setQuery] = useState("");
  const [title, setTitle] = useState("");
  const [text, setText] = useState("");
  const [scope, setScope] = useState<"global" | "personal">("personal");
  const [copied, setCopied] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const mine = scriptsForViewer(scripts, me);
  const counts = {
    all: mine.length,
    global: mine.filter(isGlobalScript).length,
    personal: mine.filter((s) => !isGlobalScript(s)).length,
  };
  const visible = mine.filter((s) => {
    if (tab === "global" && !isGlobalScript(s)) return false;
    if (tab === "personal" && isGlobalScript(s)) return false;
    const q = query.trim().toLowerCase();
    return (
      !q ||
      s.title.toLowerCase().includes(q) ||
      s.text.toLowerCase().includes(q)
    );
  });

  const add = async (e: FormEvent) => {
    e.preventDefault();
    if (!me || !title.trim() || !text.trim() || saving) return;
    const finalScope = canCreateGlobal ? scope : "personal";
    setSaving(true);
    setError("");
    try {
      const created = await createWorkspaceScript({
        title: title.trim(),
        text: text.trim(),
        scope: finalScope === "global" ? "GLOBAL" : "PERSONAL",
      });
      set((current) => ({
        ...current,
        scripts: [
          {
            ...created,
            scope: created.scope === "GLOBAL" ? "global" : "personal",
          },
          ...current.scripts,
        ],
      }));
      setTitle("");
      setText("");
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Création impossible.",
      );
    } finally {
      setSaving(false);
    }
  };

  const remove = async (id: string) => {
    setError("");
    try {
      await deleteWorkspaceScript(id);
      set((current) => ({
        ...current,
        scripts: current.scripts.filter((script) => script.id !== id),
      }));
    } catch (failure) {
      setError(
        failure instanceof Error ? failure.message : "Suppression impossible.",
      );
    }
  };

  const copy = async (id: string, value: string) => {
    try {
      await navigator.clipboard.writeText(value);
      setCopied(id);
      window.setTimeout(() => setCopied(undefined), 1500);
    } catch {
      /* presse-papiers indisponible : on ne fait rien */
    }
  };

  const tabs: { key: Tab; label: string }[] = [
    { key: "all", label: "Tous" },
    { key: "global", label: "Globaux" },
    { key: "personal", label: "Personnels" },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHead
        title="Scripts"
        sub="Messages préconstruits : globaux pour l'équipe, personnels pour toi"
      />

      <div className="grid min-h-0 flex-1 gap-8 overflow-auto p-8 lg:grid-cols-[1fr_380px]">
        {error && (
          <p role="alert" className="text-sm text-destructive lg:col-span-2">
            {error}
          </p>
        )}
        {/* ------------------------------ Liste ------------------------------ */}
        <section className="min-w-0">
          <div className="mb-5 flex flex-wrap items-center gap-3">
            <label className="relative block w-72">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un script"
                className={cn(field, "h-10 pl-9")}
              />
            </label>
            <div className="flex gap-1.5">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setTab(t.key)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs transition-colors",
                    tab === t.key
                      ? "bg-primary text-primary-foreground"
                      : "bg-secondary text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t.label}{" "}
                  <span className="tabular-nums opacity-70">
                    {counts[t.key]}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {!visible.length && (
            <p className="py-12 text-muted-foreground">
              {mine.length
                ? "Aucun script ne correspond."
                : "Aucun script personnel."}
            </p>
          )}

          <div className="grid gap-4 xl:grid-cols-2">
            {visible.map((s) => {
              const global = isGlobalScript(s);
              const author = members.find((m) => m.id === s.ownerId)?.name;
              return (
                <article
                  key={s.id}
                  className="group flex flex-col rounded-xl border bg-card p-5 transition-colors hover:border-primary/40"
                >
                  <div className="flex items-start justify-between gap-3">
                    <h2 className="font-semibold">{s.title}</h2>
                    <span
                      className={cn(
                        "flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-medium tracking-wide uppercase ring-1 ring-inset",
                        global
                          ? "bg-primary/10 text-primary ring-primary/25"
                          : "bg-violet-400/10 text-violet-300 ring-violet-400/25",
                      )}
                    >
                      {global ? (
                        <Globe className="h-3 w-3" />
                      ) : (
                        <Lock className="h-3 w-3" />
                      )}
                      {global ? "Global" : "Personnel"}
                    </span>
                  </div>
                  <p className="mt-3 flex-1 text-sm leading-relaxed whitespace-pre-wrap text-muted-foreground">
                    {s.text}
                  </p>
                  <div className="mt-4 flex items-center justify-between gap-2">
                    <span className="truncate text-xs text-muted-foreground">
                      {global && author ? `Par ${author}` : ""}
                    </span>
                    <div className="flex gap-1">
                      <button
                        onClick={() => copy(s.id, s.text)}
                        className="flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                      >
                        {copied === s.id ? (
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copied === s.id ? "Copié" : "Copier"}
                      </button>
                      {canManageScript(s, me) && (
                        <button
                          onClick={() => remove(s.id)}
                          aria-label={`Supprimer ${s.title}`}
                          className="flex items-center rounded-md px-2 py-1.5 text-muted-foreground transition-colors hover:bg-destructive/15 hover:text-destructive"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </section>

        {/* --------------------------- Nouveau script --------------------------- */}
        <form
          onSubmit={add}
          className="h-fit space-y-3 rounded-2xl border bg-card p-6 lg:sticky lg:top-0"
        >
          <h2 className="font-semibold">Nouveau script</h2>

          {canCreateGlobal && (
            <div
              className="flex rounded-lg bg-secondary p-0.5 text-xs"
              role="radiogroup"
              aria-label="Visibilité"
            >
              {(
                [
                  ["personal", "Personnel", Lock],
                  ["global", "Global (équipe)", Globe],
                ] as const
              ).map(([v, label, Icon]) => (
                <button
                  key={v}
                  type="button"
                  role="radio"
                  aria-checked={scope === v}
                  onClick={() => setScope(v)}
                  className={cn(
                    "flex flex-1 items-center justify-center gap-1.5 rounded-md py-1.5 transition-colors",
                    scope === v
                      ? "bg-primary text-primary-foreground"
                      : "text-muted-foreground",
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {label}
                </button>
              ))}
            </div>
          )}

          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Titre"
            className={cn(field, "h-11")}
            required
          />
          <textarea
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Message"
            rows={6}
            className={cn(field, "resize-y py-3")}
            required
          />
          <p className="text-xs text-muted-foreground">
            {canCreateGlobal && scope === "global"
              ? "Visible par toute l'équipe, dans Ma file."
              : "Visible uniquement par toi."}
          </p>
          <Button
            type="submit"
            className="w-full"
            disabled={!title.trim() || !text.trim() || saving}
          >
            {saving ? "Enregistrement…" : "Ajouter"}
          </Button>
        </form>
      </div>
    </div>
  );
}
