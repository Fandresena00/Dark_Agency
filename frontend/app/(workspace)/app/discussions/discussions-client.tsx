"use client";

import { PageHead } from "@/components/PageHead";
import { Button } from "@/components/ui/button";
import {
  Avatar,
  MAX_QUEUE,
  MessageThread,
  QueueMeter,
  StatusBadges,
  eur,
  formatAt,
  previewText,
} from "@/lib/crm-parts";
import { useCrm } from "@/lib/crm-store";
import { getTelegramMessages } from "@/lib/auth";
import { cn } from "@/lib/utils";
import {
  ArrowRight,
  Check,
  Lock,
  MessageSquareText,
  RefreshCw,
  Search,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";

type Filter = "all" | "unread" | "payer" | "new";

export default function DiscussionsClient() {
  const { conversations, members, media, me, set, refreshTelegram } = useCrm();
  const [selected, setSelected] = useState<string>();
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");

  useEffect(() => {
    window.dispatchEvent(new Event("telegram-accounts-updated"));
  }, []);

  const mine = conversations.filter(
    (c) => c.inQueue && c.assignedTo === me?.id,
  );
  const full = mine.length >= MAX_QUEUE;

  const sorted = useMemo(
    () =>
      [...conversations].sort(
        (a, b) => (b.messages.at(-1)?.at ?? 0) - (a.messages.at(-1)?.at ?? 0),
      ),
    [conversations],
  );

  const counts: Record<Filter, number> = {
    all: conversations.length,
    unread: conversations.filter((c) => c.unread > 0).length,
    payer: conversations.filter((c) => c.payer).length,
    new: conversations.filter((c) => c.isNew).length,
  };

  const visible = sorted.filter((c) => {
    if (filter === "unread" && c.unread === 0) return false;
    if (filter === "payer" && !c.payer) return false;
    if (filter === "new" && !c.isNew) return false;
    const q = query.trim().toLowerCase();
    return !q || c.fan.toLowerCase().includes(q);
  });

  const current =
    conversations.find((c) => c.id === selected) ?? visible[0] ?? undefined;
  const owner = current?.inQueue
    ? members.find((m) => m.id === current.assignedTo)
    : undefined;
  const inMyQueue = current?.inQueue && current.assignedTo === me?.id;
  const inOtherQueue = current?.inQueue && !inMyQueue;

  useEffect(() => {
    if (!current?.telegramAccountId || !current.telegramPeerId) return;
    let active = true;
    void getTelegramMessages(current.telegramAccountId, current.telegramPeerId)
      .then((messages) => {
        if (!active) return;
        set((state) => ({
          ...state,
          conversations: state.conversations.map((conversation) =>
            conversation.id === current.id
              ? {
                  ...conversation,
                  messages: [...messages]
                    .sort((a, b) => a.date - b.date)
                    .map((message) => ({
                      id: String(message.id),
                      from: message.outgoing ? "agent" : "fan",
                      text: message.text,
                      at: message.date * 1_000,
                    })),
                }
              : conversation,
          ),
        }));
      })
      .catch(() => undefined);
    return () => {
      active = false;
    };
  }, [current?.id, current?.telegramAccountId, current?.telegramPeerId, set]);

  const addToQueue = (id: string) => {
    if (!me || full) return;
    set((state) => ({
      ...state,
      conversations: state.conversations.map((item) =>
        item.id === id ? { ...item, inQueue: true, assignedTo: me.id } : item,
      ),
    }));
  };

  const tabs: { key: Filter; label: string }[] = [
    { key: "all", label: "Tous" },
    { key: "unread", label: "Non lus" },
    { key: "payer", label: "Payeurs" },
    { key: "new", label: "Nouveaux" },
  ];

  return (
    <div className="flex h-full min-h-0 flex-col">
      <PageHead
        title="Discussions"
        sub="Toutes les conversations, en lecture seule"
      >
        <div className="flex items-center gap-4">
          <QueueMeter used={mine.length} />
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={refreshTelegram}
          >
            <RefreshCw className="mr-2 h-4 w-4" /> Actualiser
          </Button>
          <Link
            href="/app/file"
            className="group inline-flex items-center gap-2 rounded-lg border border-primary/40 px-4 py-2 text-sm text-primary transition-colors hover:bg-primary/10"
          >
            Aller à Ma file
            <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
          </Link>
        </div>
      </PageHead>

      <div className="flex min-h-0 flex-1">
        {/* ------------------------------ Liste ------------------------------ */}
        <section className="flex w-[400px] shrink-0 flex-col border-r">
          <div className="space-y-3 p-4">
            <label className="relative block">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Rechercher un client"
                className="h-10 w-full rounded-lg border bg-card pr-3 pl-9 text-sm outline-none transition-colors placeholder:text-muted-foreground focus:border-primary/60"
              />
            </label>
            <div className="flex flex-wrap gap-1.5">
              {tabs.map((t) => (
                <button
                  key={t.key}
                  onClick={() => setFilter(t.key)}
                  className={cn(
                    "rounded-full px-3 py-1 text-xs transition-colors",
                    filter === t.key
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

          <div className="min-h-0 flex-1 overflow-auto px-2 pb-4">
            {!conversations.length && (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                Aucune conversation enregistrée.
              </p>
            )}
            {!!conversations.length && !visible.length && (
              <p className="px-3 py-8 text-center text-sm text-muted-foreground">
                Aucune conversation ne correspond.
              </p>
            )}
            {visible.map((c) => {
              const active = current?.id === c.id;
              const last = c.messages.at(-1);
              return (
                <button
                  key={c.id}
                  onClick={() => setSelected(c.id)}
                  className={cn(
                    "relative mb-0.5 flex w-full items-center gap-3 rounded-xl px-3 py-3 text-left transition-colors",
                    active ? "bg-accent/70" : "hover:bg-accent/30",
                  )}
                >
                  {active && (
                    <span className="absolute top-3 bottom-3 left-0 w-0.5 rounded-full bg-primary" />
                  )}
                  <Avatar name={c.fan} size={42} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-baseline justify-between gap-2">
                      <p
                        className={cn(
                          "truncate text-sm",
                          c.unread ? "font-semibold" : "font-medium",
                        )}
                      >
                        {c.fan}
                      </p>
                      {last && (
                        <span className="shrink-0 text-[11px] text-muted-foreground">
                          {formatAt(last.at)}
                        </span>
                      )}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2">
                      <p
                        className={cn(
                          "min-w-0 flex-1 truncate text-xs",
                          c.unread
                            ? "text-foreground/90"
                            : "text-muted-foreground",
                        )}
                      >
                        {previewText(last)}
                      </p>
                      {c.inQueue && (
                        <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                          En file
                        </span>
                      )}
                      {c.unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* ----------------------------- Aperçu ------------------------------ */}
        <section className="flex min-w-0 flex-1 flex-col">
          {current ? (
            <>
              <div className="flex shrink-0 items-center justify-between gap-4 border-b px-6 py-4">
                <div className="flex min-w-0 items-center gap-3">
                  <Avatar name={current.fan} size={44} />
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="truncate font-semibold">{current.fan}</h2>
                      <StatusBadges conversation={current} />
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {current.messages.length} messages · {eur(current.spent)}{" "}
                      dépensés
                    </p>
                  </div>
                </div>

                {inMyQueue ? (
                  <Link
                    href="/app/file"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary/15 px-3 py-2 text-sm font-medium text-primary transition-colors hover:bg-primary/25"
                  >
                    <Check className="h-4 w-4" /> Dans ma file
                  </Link>
                ) : inOtherQueue ? (
                  <span className="rounded-lg bg-secondary px-3 py-2 text-sm text-muted-foreground">
                    Déjà dans la file de {owner?.name ?? "quelqu'un d'autre"}
                  </span>
                ) : (
                  <Button
                    disabled={full || !me}
                    onClick={() => addToQueue(current.id)}
                    title={full ? "Ta file est pleine (5/5)" : undefined}
                  >
                    {full ? "File pleine (5/5)" : "Ajouter à ma file"}
                  </Button>
                )}
              </div>

              <div
                className="min-h-0 flex-1 overflow-auto px-8 py-6"
                key={current.id}
              >
                <MessageThread
                  messages={current.messages}
                  media={media}
                  muted
                />
              </div>

              <div className="flex shrink-0 items-center gap-3 border-t bg-card/40 px-6 py-4 text-sm text-muted-foreground">
                <Lock className="h-4 w-4 shrink-0" />
                <p>
                  {inMyQueue
                    ? "Réponds depuis Ma file, là où tout le contexte est réuni."
                    : inOtherQueue
                      ? "Cette conversation est suivie par un autre membre de l'équipe."
                      : full
                        ? "Libère une place dans Ma file pour pouvoir répondre."
                        : "Lecture seule. Ajoute cette conversation à ta file pour répondre."}
                </p>
              </div>
            </>
          ) : (
            <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
              <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary">
                <MessageSquareText className="h-6 w-6" />
              </span>
              <p>Choisis une conversation</p>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
