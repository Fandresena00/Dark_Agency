"use client";

import { MediaAssetView } from "@/components/MediaAssetView";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import {
  createPpvOrder,
  createPpvPaymentLink,
  getPpvPrice,
  recordTelegramQueueActivity,
  removeTelegramQueueEntry,
  sendTelegramMessage,
  updateTelegramQueueEntry,
} from "@/lib/auth";
import {
  Avatar,
  MAX_PINNED_QUEUE,
  MAX_QUEUE,
  MessageThread,
  QueueMeter,
  StatusBadges,
  eur,
  formatAt,
  previewText,
} from "@/lib/crm-parts";
import { EMOJIS, useCrm, type MediaAsset, type Message } from "@/lib/crm-store";
import {
  mediaForModel,
  purchaseHistory,
  purchasedMediaIds,
  sentMediaIds,
} from "@/lib/media";
import { scriptsForViewer } from "@/lib/scripts";
import { useTelegramHistory } from "@/lib/use-telegram-history";
import { cn } from "@/lib/utils";
import {
  Images,
  ListTodo,
  LoaderCircle,
  Pin,
  Plus,
  SendHorizontal,
  ShoppingBag,
  Smile,
  UserRound,
  X,
} from "lucide-react";
import Link from "next/link";
import {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";

const MAX_MESSAGE_LENGTH = 4096;

export default function FilePage() {
  const { conversations, models, media, scripts, me, set, refreshQueue } =
    useCrm();
  const queue = useMemo(
    () => conversations.filter((c) => c.inQueue && c.assignedTo === me?.id),
    [conversations, me?.id],
  );
  const [selected, setSelected] = useState<string>();
  const [draft, setDraft] = useState("");
  const [trayOpen, setTrayOpen] = useState(false);
  const [picked, setPicked] = useState<MediaAsset>();
  const [paid, setPaid] = useState(true);
  const [price, setPrice] = useState("");
  const [priceLoading, setPriceLoading] = useState(false);
  const [paymentBusy, setPaymentBusy] = useState(false);
  const [pendingInvoice, setPendingInvoice] = useState<{
    conversationId: string;
    mediaId: string;
    url: string;
    priceUsd: string;
  }>();
  const [sendError, setSendError] = useState("");
  const [sending, setSending] = useState(false);
  const [queueError, setQueueError] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const historyScrollRef = useRef<HTMLDivElement>(null);
  const previousScrollHeight = useRef<number | null>(null);
  const lastActivitySentAt = useRef(0);
  const sendLock = useRef(false);
  const composerRef = useRef<HTMLTextAreaElement>(null);

  const current = queue.find((c) => c.id === selected) ?? queue[0];
  const {
    loading,
    loadingOlder,
    hasOlder,
    error: historyError,
    loadOlder,
  } = useTelegramHistory(current, current?.messages ?? [], set);
  const model = current?.model ?? models.find((m) => m.id === current?.modelId);
  const myScripts = scriptsForViewer(scripts, me);
  const purchases = current ? purchaseHistory(current.messages) : [];
  const paidMedia = current
    ? media.filter((a) => purchasedMediaIds(current.messages).has(a.id))
    : [];
  const modelMedia = current ? mediaForModel(media, current.modelId) : [];
  const alreadySent = current
    ? sentMediaIds(current.messages)
    : new Set<string>();
  const pinnedCount = queue.filter(
    (conversation) => conversation.isPinned,
  ).length;
  const priceValue = Number(price);
  const priceOk = Number.isFinite(priceValue) && priceValue > 0;

  useEffect(() => {
    if (!picked || !paid) return;
    let active = true;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setPriceLoading(true);
    setSendError("");
    if (!current?.telegramAccountId || !current.conversationId) { setSendError("Cette conversation doit être synchronisée et assignée à un chatteur avant de proposer un média payant."); setPriceLoading(false); return; }
    void getPpvPrice(picked.id, current.telegramAccountId, current.conversationId)
      .then((configured) => {
        if (active) setPrice(configured.priceUsd);
      })
      .catch((failure: unknown) => {
        if (active)
          setSendError(
            failure instanceof Error
              ? failure.message
              : "Aucun prix PPV configuré pour ce média.",
          );
      })
      .finally(() => {
        if (active) setPriceLoading(false);
      });
    return () => {
      active = false;
    };
  }, [paid, picked]);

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
    const timer = window.setInterval(() => void refreshQueue(), 60_000);
    return () => window.clearInterval(timer);
  }, [refreshQueue]);

  useEffect(() => {
    if (!current?.queueEntryId) return;
    const recordActivity = () => {
      const now = Date.now();
      if (now - lastActivitySentAt.current < 60_000) return;
      lastActivitySentAt.current = now;
      void recordTelegramQueueActivity(current.queueEntryId!).catch(
        (failure: unknown) => {
          setQueueError(
            failure instanceof Error
              ? failure.message
              : "Impossible d’enregistrer l’activité dans Ma file.",
          );
        },
      );
    };
    window.addEventListener("pointerdown", recordActivity, { passive: true });
    window.addEventListener("keydown", recordActivity);
    return () => {
      window.removeEventListener("pointerdown", recordActivity);
      window.removeEventListener("keydown", recordActivity);
    };
  }, [current?.queueEntryId]);

  useEffect(() => {
    if (current?.id && !loading) {
      endRef.current?.scrollIntoView({ behavior: "auto", block: "end" });
    }
  }, [current?.id, loading]);

  useLayoutEffect(() => {
    const container = historyScrollRef.current;
    if (!container || previousScrollHeight.current === null) return;
    container.scrollTop +=
      container.scrollHeight - previousScrollHeight.current;
    previousScrollHeight.current = null;
  }, [current?.messages.length]);

  const appendMessage = (conversationId: string, message: Message) =>
    set((s) => ({
      ...s,
      conversations: s.conversations.map((c) =>
        c.id === conversationId
          ? { ...c, messages: [...c.messages, message] }
          : c,
      ),
    }));

  const replaceMessage = (
    conversationId: string,
    id: string,
    message?: Message,
  ) =>
    set((state) => ({
      ...state,
      conversations: state.conversations.map((conversation) =>
        conversation.id !== conversationId
          ? conversation
          : {
              ...conversation,
              messages: conversation.messages.flatMap((item) =>
                item.id !== id ? [item] : message ? [message] : [],
              ),
            },
      ),
    }));

  const send = async () => {
    const text = draft.trim();
    if (
      !current ||
      !text ||
      text.length > MAX_MESSAGE_LENGTH ||
      sendLock.current
    )
      return;
    sendLock.current = true;
    setSending(true);
    setSendError("");
    const optimisticId = `pending:${crypto.randomUUID()}`;
    appendMessage(current.id, {
      id: optimisticId,
      from: "agent",
      text,
      at: Date.now(),
      deliveryStatus: "SENDING",
    });
    setDraft("");
    try {
      if (current.telegramAccountId && current.telegramPeerId) {
        const sent = await sendTelegramMessage(
          current.telegramAccountId,
          current.telegramPeerId,
          text,
          optimisticId,
        );
        replaceMessage(current.id, optimisticId, {
          id: String(sent.id),
          from: "agent",
          text: sent.text,
          at: sent.date * 1_000,
          deliveryStatus: sent.deliveryStatus,
        });
        return;
      }
      throw new Error(
        "Cette conversation Telegram n’est pas disponible pour l’envoi.",
      );
    } catch (failure) {
      replaceMessage(current.id, optimisticId, {
        id: optimisticId,
        from: "agent",
        text,
        at: Date.now(),
        deliveryStatus: "FAILED",
      });
      setDraft(text);
      setSendError(
        failure instanceof Error
          ? failure.message
          : "Impossible d'envoyer le message Telegram.",
      );
    } finally {
      sendLock.current = false;
      setSending(false);
    }
  };

  const appendEmoji = (emoji: string) => {
    const composer = composerRef.current;
    const start = composer?.selectionStart ?? draft.length;
    const end = composer?.selectionEnd ?? start;
    if (draft.length - (end - start) + emoji.length > MAX_MESSAGE_LENGTH)
      return;
    const next = `${draft.slice(0, start)}${emoji}${draft.slice(end)}`;
    setDraft(next);
    requestAnimationFrame(() => {
      composer?.focus();
      composer?.setSelectionRange(start + emoji.length, start + emoji.length);
    });
  };

  /** Gratuit : média envoyé tel quel. Payant : le lien est créé et confirmé côté serveur. */
  const sendMedia = async () => {
    if (!current || !picked) return;
    if (paid) {
      if (
        !priceOk ||
        !current.telegramAccountId ||
        !current.conversationId ||
        !current.telegramPeerId ||
        paymentBusy
      )
        return;
      setPaymentBusy(true);
      setSendError("");
      try {
        const reusable =
          pendingInvoice?.conversationId === current.conversationId &&
          pendingInvoice.mediaId === picked.id
            ? pendingInvoice
            : undefined;
        const generated =
          reusable ??
          (await createPpvOrder({
            socialMediaId: current.telegramAccountId,
            conversationId: current.conversationId,
            mediaId: picked.id,
          }).then(async (order) => ({
            conversationId: current.conversationId!,
            mediaId: picked.id,
            priceUsd: order.priceUsd,
            url: (await createPpvPaymentLink(order.id)).paymentUrl,
          })));
        const invoice = generated!;
        setPendingInvoice(invoice);
        const sent = await sendTelegramMessage(
          current.telegramAccountId,
          current.telegramPeerId,
          invoice.url,
        );
        appendMessage(current.id, {
          id: String(sent.id),
          from: "agent",
          text: invoice.url,
          at: sent.date * 1000,
          mediaId: picked.id,
          price: Number(invoice.priceUsd),
          unlocked: false,
          link: invoice.url,
        });
        setPendingInvoice(undefined);
      } catch (failure) {
        setSendError(
          failure instanceof Error
            ? failure.message
            : "Impossible de créer le lien de paiement.",
        );
        return;
      } finally {
        setPaymentBusy(false);
      }
    } else {
      appendMessage(current.id, {
        id: `local:${crypto.randomUUID()}`,
        from: "agent",
        text: draft.trim(),
        at: Date.now(),
        mediaId: picked.id,
      });
      setDraft("");
    }
    setPicked(undefined);
    setTrayOpen(false);
  };

  /** Démo : la vraie confirmation viendra de la plateforme de paiement. */
  const remove = async (conversationId: string, entryId?: string) => {
    if (!entryId) return;
    setQueueError("");
    try {
      await removeTelegramQueueEntry(entryId);
      await refreshQueue();
      if (selected === conversationId) setSelected(undefined);
    } catch (failure) {
      setQueueError(
        failure instanceof Error
          ? failure.message
          : "Impossible de retirer cette conversation de Ma file.",
      );
    }
  };

  const togglePinned = async (entryId?: string, isPinned = false) => {
    if (!entryId) return;
    if (!isPinned && pinnedCount >= MAX_PINNED_QUEUE) {
      setQueueError(
        `Vous pouvez épingler au maximum ${MAX_PINNED_QUEUE} conversations.`,
      );
      return;
    }
    setQueueError("");
    try {
      await updateTelegramQueueEntry(entryId, !isPinned);
      await refreshQueue();
    } catch (failure) {
      setQueueError(
        failure instanceof Error
          ? failure.message
          : "Impossible de modifier l’épinglage.",
      );
    }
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
            Jusqu’à 20 conversations · 5 épinglées au maximum
          </p>
          <QueueMeter used={queue.length} className="mt-3" />
        </div>

        {queueError && (
          <p
            role="alert"
            className="border-b px-4 py-2 text-sm text-destructive"
          >
            {queueError}
          </p>
        )}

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
                  onClick={() => {
                    setSelected(c.id);
                    setTrayOpen(false);
                    setPicked(undefined);
                    setSendError("");
                  }}
                  className="flex min-w-0 flex-1 items-center gap-3 px-3 py-3 text-left"
                >
                  <Avatar name={c.fan} size={42} src={c.profilePhotoUrl} />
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
                        {previewText(last) || "Aucun message"}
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
                  onClick={() =>
                    void togglePinned(c.queueEntryId, Boolean(c.isPinned))
                  }
                  aria-label={
                    c.isPinned ? `Désépingler ${c.fan}` : `Épingler ${c.fan}`
                  }
                  title={
                    c.isPinned
                      ? "Désépingler"
                      : pinnedCount >= MAX_PINNED_QUEUE
                        ? "Limite de 5 épinglées atteinte"
                        : "Épingler"
                  }
                  disabled={!c.isPinned && pinnedCount >= MAX_PINNED_QUEUE}
                  className={cn(
                    "mr-1 flex h-7 w-7 shrink-0 items-center justify-center rounded-md transition-colors disabled:opacity-40",
                    c.isPinned
                      ? "text-primary"
                      : "hidden text-muted-foreground group-hover:flex hover:bg-white/10 hover:text-foreground focus-visible:flex",
                  )}
                >
                  <Pin
                    className="h-4 w-4"
                    fill={c.isPinned ? "currentColor" : "none"}
                  />
                </button>
                <button
                  onClick={() => void remove(c.id, c.queueEntryId)}
                  aria-label={`Retirer ${c.fan} de ma file`}
                  className="mr-2 hidden h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors group-hover:flex hover:bg-white/10 hover:text-foreground focus-visible:flex"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            );
          })}

          {queue.length < MAX_QUEUE && (
            <Link
              href="/app/discussions"
              className="flex items-center gap-3 rounded-xl border border-dashed px-3 py-3 text-sm text-muted-foreground transition-colors hover:border-primary/50 hover:text-primary"
            >
              <span className="flex h-[42px] w-[42px] items-center justify-center rounded-full bg-secondary">
                <Plus className="h-4 w-4" />
              </span>
              Ajouter une conversation
            </Link>
          )}
        </div>
      </aside>

      {/* ------------------------------ Chat ------------------------------ */}
      <section className="flex min-w-0 flex-1 flex-col">
        {current ? (
          <>
            <div className="flex shrink-0 items-center gap-3 border-b px-6 py-4">
              <Avatar name={current.fan} size={44} src={current.profilePhotoUrl} />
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

            <div
              ref={historyScrollRef}
              onScroll={(event) => {
                if (
                  event.currentTarget.scrollTop > 40 ||
                  !hasOlder ||
                  loadingOlder
                )
                  return;
                previousScrollHeight.current = event.currentTarget.scrollHeight;
                void loadOlder();
              }}
              className="min-h-0 flex-1 overflow-auto px-8 py-6"
            >
              {hasOlder && (
                <button
                  type="button"
                  onClick={() => {
                    const container = historyScrollRef.current;
                    if (container)
                      previousScrollHeight.current = container.scrollHeight;
                    void loadOlder();
                  }}
                  disabled={loadingOlder}
                  className="mx-auto mb-3 block text-xs text-primary disabled:opacity-60"
                >
                  {loadingOlder ? "Chargement…" : "Charger plus de messages"}
                </button>
              )}
              {loadingOlder && (
                <p
                  className="mb-3 text-center text-xs text-muted-foreground"
                  role="status"
                >
                  Chargement des anciens messages…
                </p>
              )}
              <MessageThread messages={current.messages} media={media} />
              {loading && (
                <p
                  className="mt-3 text-center text-sm text-muted-foreground"
                  role="status"
                >
                  Chargement des messages…
                </p>
              )}
              <div ref={endRef} />
            </div>

            <div className="shrink-0 border-t p-4">
              {/* ---- Plateau média ---- */}
              {trayOpen && (
                <div className="mb-3 animate-in fade-in slide-in-from-bottom-1 rounded-xl border bg-card/60 p-3 duration-200">
                  <div className="mb-2 flex items-center justify-between">
                    <p className="text-xs font-semibold">
                      Médias de {model?.name ?? "ce modèle"}{" "}
                      <span className="font-normal text-muted-foreground">
                        · {modelMedia.length}
                      </span>
                    </p>
                    <Link
                      href="/app/medias"
                      className="text-xs text-primary hover:underline"
                    >
                      Bibliothèque
                    </Link>
                  </div>
                  {modelMedia.length ? (
                    <div className="flex gap-2 overflow-x-auto pb-1">
                      {modelMedia.map((a) => (
                        <button
                          key={a.id}
                          onClick={() => setPicked(a)}
                          className={cn(
                            "relative shrink-0 overflow-hidden rounded-lg ring-2 transition-all",
                            picked?.id === a.id
                              ? "ring-primary"
                              : "ring-transparent hover:ring-white/20",
                          )}
                          title={a.name}
                        >
                          <MediaAssetView
                            asset={a}
                            controls={false}
                            className="h-20 w-28 min-h-0"
                          />
                          <span className="absolute bottom-1 left-1 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">
                            {a.kind === "video" ? "Vidéo" : "Photo"}
                          </span>
                          {alreadySent.has(a.id) && (
                            <span className="absolute top-1 right-1 rounded bg-black/55 px-1.5 py-0.5 text-[10px] text-white">
                              Envoyé
                            </span>
                          )}
                        </button>
                      ))}
                    </div>
                  ) : (
                    <p className="py-3 text-sm text-muted-foreground">
                      Aucun média pour ce modèle. Ajoute-en depuis la
                      bibliothèque.
                    </p>
                  )}

                  {picked && (
                    <div className="mt-3 flex flex-wrap items-center gap-3 border-t pt-3">
                      <p className="min-w-0 flex-1 truncate text-sm font-medium">
                        {picked.name}
                      </p>
                      <div className="flex rounded-lg bg-secondary p-0.5 text-xs">
                        {[
                          { v: false, label: "Gratuit" },
                          { v: true, label: "Payant" },
                        ].map((o) => (
                          <button
                            key={o.label}
                            onClick={() => setPaid(o.v)}
                            className={cn(
                              "rounded-md px-3 py-1.5 transition-colors",
                              paid === o.v
                                ? "bg-primary text-primary-foreground"
                                : "text-muted-foreground",
                            )}
                          >
                            {o.label}
                          </button>
                        ))}
                      </div>
                      {paid && (
                        <div className="rounded-md bg-secondary px-3 py-1.5 text-sm tabular-nums">
                          {priceLoading
                            ? "Chargement du prix…"
                            : priceOk
                              ? `$${priceValue.toFixed(2)} USD`
                              : "Prix PPV non configuré"}
                        </div>
                      )}
                      <button
                        onClick={sendMedia}
                        disabled={
                          (paid && (!priceOk || priceLoading || paymentBusy)) ||
                          (!paid && sending)
                        }
                        className="rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-opacity disabled:opacity-30"
                      >
                        {paymentBusy
                          ? "Création du lien…"
                          : paid
                            ? "Envoyer le lien"
                            : "Envoyer"}
                      </button>
                      <p className="basis-full text-[11px] text-muted-foreground">
                        {paid
                          ? "Le lien NOWPayments est généré côté serveur ; la vente reste en attente jusqu’à confirmation vérifiée."
                          : "Le média est envoyé tel quel, sans paiement."}
                      </p>
                    </div>
                  )}
                </div>
              )}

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
                <button
                  onClick={() => setTrayOpen((v) => !v)}
                  aria-label="Envoyer un média"
                  aria-pressed={trayOpen}
                  className={cn(
                    "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                    trayOpen
                      ? "bg-accent text-primary"
                      : "text-muted-foreground hover:bg-white/5 hover:text-foreground",
                  )}
                >
                  <Images className="h-4 w-4" />
                </button>
                <Popover>
                  <PopoverTrigger asChild>
                    <button
                      type="button"
                      aria-label="Afficher les emojis"
                      title="Emojis"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-white/5 hover:text-foreground"
                    >
                      <Smile className="h-4 w-4" />
                    </button>
                  </PopoverTrigger>
                  <PopoverContent align="start" className="w-64 p-2">
                    <div className="grid grid-cols-7 gap-1">
                      {EMOJIS.map((emoji) => (
                        <button
                          key={emoji}
                          type="button"
                          onClick={() => appendEmoji(emoji)}
                          aria-label={`Ajouter ${emoji}`}
                          className="flex h-8 w-8 items-center justify-center rounded-md text-lg hover:bg-accent"
                        >
                          {emoji}
                        </button>
                      ))}
                    </div>
                  </PopoverContent>
                </Popover>
                <textarea
                  ref={composerRef}
                  value={draft}
                  maxLength={MAX_MESSAGE_LENGTH}
                  onChange={(e) =>
                    setDraft(e.target.value.slice(0, MAX_MESSAGE_LENGTH))
                  }
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      void send();
                    }
                  }}
                  rows={3}
                  aria-label="Message à envoyer"
                  placeholder={`Répondre à ${current.fan}…`}
                  className="max-h-36 min-h-20 flex-1 resize-y bg-transparent px-2 py-1.5 text-sm outline-none placeholder:text-muted-foreground"
                />
                <button
                  onClick={() => void send()}
                  disabled={
                    !draft.trim() ||
                    sending ||
                    draft.trim().length > MAX_MESSAGE_LENGTH
                  }
                  aria-label={sending ? "Envoi en cours" : "Envoyer"}
                  title={`${draft.trim().length}/${MAX_MESSAGE_LENGTH} caractères`}
                  className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-primary-foreground transition-opacity disabled:opacity-30"
                >
                  {sending ? (
                    <LoaderCircle className="h-4 w-4 animate-spin" />
                  ) : (
                    <SendHorizontal className="h-4 w-4" />
                  )}
                </button>
              </div>
              <p className="mt-1 text-right text-[11px] text-muted-foreground">
                {draft.length}/{MAX_MESSAGE_LENGTH}
              </p>
              {(historyError || sendError) && (
                <p role="alert" className="mt-2 text-sm text-destructive">
                  {historyError || sendError}
                </p>
              )}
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
                    <span className="block truncate">
                      {media.find((a) => a.id === p.mediaId)?.name ?? p.text}
                    </span>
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
                    <span className="flex items-center justify-between gap-2 font-medium">
                      {s.title}
                      {s.scope === "personal" && (
                        <span className="text-[10px] font-normal text-violet-300">
                          Perso
                        </span>
                      )}
                    </span>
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
