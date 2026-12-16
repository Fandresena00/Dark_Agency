"use client";

import {
  Avatar,
  eur,
  formatAt,
  MAX_QUEUE,
  MessageThread,
  QueueMeter,
  StatusBadges,
} from "@/components/crm-parts";
import { uid, useCrm } from "@/lib/crm-store";
import { purchasedMediaIds, purchaseHistory } from "@/lib/media";
import { scriptsForViewer } from "@/lib/scripts";
import { cn } from "@/lib/utils";
import {
  ListTodo,
  Plus,
  SendHorizontal,
  ShoppingBag,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export default function FilePage() {
  const { conversations, models, media, scripts, me, set } = useCrm();
  const queue = useMemo(
    () => conversations.filter((c) => c.inQueue && c.assignedTo === me?.id),
    [conversations, me?.id],
  );
  const [selected, setSelected] = useState<string>();
  const [draft, setDraft] = useState("");
  const endRef = useRef<HTMLDivElement>(null);

  const current = queue.find((c) => c.id === selected) ?? queue[0];
  const model = models.find((m) => m.id === current?.modelId);
  const myScripts = scriptsForViewer(scripts, me);
  const purchases = current ? purchaseHistory(current.messages) : [];
  const paidMedia = current
    ? media.filter((a) => purchasedMediaIds(current.messages).has(a.id))
    : [];
  const emptySlots = Math.max(0, MAX_QUEUE - queue.length);

  // Ouvrir une conversation = la marquer comme lue.
  useEffect(() => {
    if (!current || current.unread === 0) return;
    const id = current.id;
    set((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, unread: 0 } : c,
      ),
    }));
  }, [current?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [current?.id, current?.messages.length]);

  const send = () => {
    const text = draft.trim();
    if (!current || !text) return;
    const id = current.id;
    set((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === id
          ? {
              ...c,
              messages: [
                ...c.messages,
                { id: uid(), from: "agent", text, at: Date.now() },
              ],
            }
          : c,
      ),
    }));
    setDraft("");
  };

  const remove = (id: string) => {
    set((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === id ? { ...c, inQueue: false, assignedTo: undefined } : c,
      ),
    }));
  };

  return (
    <div className="flex h-full min-h-0">
      {/* ------------------------------ File ------------------------------ */}
      <aside className="flex w-[340px] shrink-0 flex-col border-r">
        <div className="border-b px-5 py-5">
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-bold tracking-wide">
              Ma file
            </h1>
            <ListTodo className="h-4 w-4 text-primary" />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Conversations actuellement assignées
          </p>
          <QueueMeter used={queue.length} className="mt-3" />
        </div>

        <div className="min-h-0 flex-1 space-y-1 overflow-auto p-2">
          {!queue.length && (
            <p className="px-3 py-4 text-sm text-muted-foreground">
              Ta file est vide. Ajoute des conversations depuis Discussions.
            </p>
          )}
          {queue.map((c) => {
            const active = c.id === current?.id;
            const last = c.messages.at(-1);
            return (
              <div
                key={c.id}
                className={cn(
                  "group relative flex items-center rounded-xl transition-colors",
                  active ? "bg-accent/70" : "hover:bg-accent/30",
                )}
              >
                {active && (
                  <span className="absolute top-3 bottom-3 left-0 w-0.5 rounded-full bg-primary" />
                )}
                <button
                  onClick={() => setSelected(c.id)}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
                >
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
                      <p className="min-w-0 flex-1 truncate text-xs text-muted-foreground">
                        {last?.text ?? "Aucun message"}
                      </p>
                      {c.unread > 0 && (
                        <span className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] font-medium text-primary-foreground">
                          {c.unread}
                        </span>
                      )}
                    </div>
                  </div>
                </button>
                <button
                  onClick={() => remove(c.id)}
                  aria-label={`Retirer ${c.fan} de ma file`}
                  className="mr-2 hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors group-hover:flex hover:bg-white/10 hover:text-foreground focus-visible:flex"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}

          {Array.from({ length: emptySlots }, (_, i) => (
            <Link
              key={`slot-${i}`}
              href="/app/discussions"
              className="flex items-center gap-3 rounded-xl border border-dashed px-3 py-3 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              <span className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-secondary">
                <Plus className="h-4 w-4" />
              </span>
              Place libre
            </Link>
          ))}
        </div>
      </aside>

      {/* ------------------------------ Chat ------------------------------ */}
      <section className="flex min-w-0 flex-1 flex-col">
        {current ? (
          <>
            <div className="flex shrink-0 items-center gap-3 border-b px-6 py-4">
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

            <div className="min-h-0 flex-1 overflow-auto px-8 py-6">
              <MessageThread messages={current.messages} media={media} />
              <div ref={endRef} />
            </div>

            <div className="shrink-0 border-t p-4">
              {myScripts.length > 0 && (
                <div className="mb-3 flex gap-2 overflow-x-auto pb-0.5">
                  {myScripts.map((s) => (
                    <button
                      key={s.id}
                      onClick={() => setDraft(s.text)}
                      className="shrink-0 rounded-full bg-secondary px-3 py-1 text-xs text-muted-foreground transition-colors hover:text-foreground"
                    >
                      {s.title}
                    </button>
                  ))}
                </div>
              )}
              <div className="flex items-end gap-2 rounded-xl border bg-card p-2 transition-colors focus-within:border-primary/60">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                  rows={1}
                  placeholder={`Répondre à ${current.fan}…`}
                  className="max-h-32 min-h-9 flex-1 resize-none bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
                />
                <button
                  onClick={send}
                  disabled={!draft.trim()}
                  aria-label="Envoyer"
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
                >
                  <SendHorizontal className="h-4 w-4" />
                </button>
              </div>
            </div>
          </>
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-muted-foreground">
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-secondary">
              <ListTodo className="h-6 w-6" />
            </span>
            <p>Choisis une conversation</p>
          </div>
        )}
      </section>

      {/* -------------------------- Fiche modèle -------------------------- */}
      <aside className="w-[340px] shrink-0 overflow-auto border-l">
        <div className="flex items-center gap-3 px-5 py-5">
          <span className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
            <UserRound className="h-5 w-5" />
          </span>
          <div>
            <p className="font-display text-sm font-bold tracking-wide">
              Fiche modèle
            </p>
            <p className="text-lg font-semibold text-primary">
              {model?.name ?? "Non attribué"}
            </p>
          </div>
        </div>

        <dl className="space-y-4 px-5 pb-6">
          {(
            [
              ["Présentation", model?.description],
              ["Langues", model?.languages],
              ["Disponibilités", model?.availability],
              ["Notes internes", model?.notes],
            ] as const
          ).map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs font-semibold">{label}</dt>
              <dd className="mt-1 text-sm leading-relaxed text-muted-foreground">
                {value || "À compléter par l'administrateur"}
              </dd>
            </div>
          ))}
        </dl>

        <Section
          title="Achats du client"
          icon={<ShoppingBag className="h-4 w-4 text-primary" />}
          badge={eur(current?.spent ?? 0)}
        >
          <p className="mb-3 text-xs text-muted-foreground">
            Total dépensé · {purchases.length} achat
            {purchases.length > 1 ? "s" : ""} détaillé
            {purchases.length > 1 ? "s" : ""}
          </p>
          {purchases.length ? (
            <ul className="space-y-1.5">
              {purchases.map((p) => (
                <li
                  key={p.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-secondary/60 px-3 py-2 text-sm"
                >
                  <span className="min-w-0">
                    <span className="block truncate">{p.text}</span>
                    <span className="text-[11px] text-muted-foreground">
                      {formatAt(p.at)}
                    </span>
                  </span>
                  <span className="shrink-0 font-medium tabular-nums">
                    {eur(p.price ?? 0)}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun achat détaillé dans cette conversation.</Empty>
          )}
        </Section>

        <Section title="Médias payés">
          {paidMedia.length ? (
            <ul className="space-y-1.5">
              {paidMedia.map((a) => (
                <li
                  key={a.id}
                  className="flex items-center justify-between gap-3 rounded-lg bg-secondary/60 px-3 py-2 text-sm"
                >
                  <span className="truncate">{a.name}</span>
                  <span className="shrink-0 rounded bg-primary/15 px-1.5 py-0.5 text-[10px] font-medium text-primary">
                    {a.kind === "video" ? "Vidéo" : "Photo"}
                  </span>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun média payé pour le moment.</Empty>
          )}
        </Section>

        <Section title="Scripts">
          {myScripts.length ? (
            <ul className="space-y-1.5">
              {myScripts.map((s) => (
                <li key={s.id}>
                  <button
                    onClick={() => setDraft(s.text)}
                    disabled={!current}
                    className="w-full rounded-lg bg-secondary/60 px-3 py-2 text-left text-sm transition-colors hover:bg-accent/60 disabled:opacity-40"
                  >
                    <span className="block font-medium">{s.title}</span>
                    <span className="line-clamp-1 text-xs text-muted-foreground">
                      {s.text}
                    </span>
                  </button>
                </li>
              ))}
            </ul>
          ) : (
            <Empty>Aucun script personnel.</Empty>
          )}
        </Section>
      </aside>
    </div>
  );
}

function Section({
  title,
  icon,
  badge,
  children,
}: {
  title: string;
  icon?: ReactNode;
  badge?: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t px-5 py-5">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="font-display flex items-center gap-2 text-sm font-bold tracking-wide">
          {icon}
          {title}
        </h3>
        {badge && (
          <span className="rounded-full bg-primary/15 px-2.5 py-0.5 text-xs font-semibold text-primary tabular-nums">
            {badge}
          </span>
        )}
      </div>
      {children}
    </section>
  );
}

function Empty({ children }: { children: ReactNode }) {
  return (
    <p className="rounded-lg bg-secondary/50 px-3 py-3 text-sm text-muted-foreground">
      {children}
    </p>
  );
}
