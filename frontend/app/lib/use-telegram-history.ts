"use client";

import { useCallback, useEffect, useState } from "react";
import { getTelegramMessages } from "./auth";
import type { Message, State } from "./crm-types";

const PAGE_SIZE = 30;

export function useTelegramHistory(
  conversation:
    | {
        id: string;
        telegramAccountId?: string;
        telegramPeerId?: string;
      }
    | undefined,
  messages: Message[],
  set: (fn: (state: State) => State) => void,
) {
  const [status, setStatus] = useState({
    conversationId: "",
    loadingOlder: false,
    hasOlder: false,
    error: "",
  });
  const id = conversation?.id;
  const telegramAccountId = conversation?.telegramAccountId;
  const telegramPeerId = conversation?.telegramPeerId;
  const isTelegramConversation = Boolean(
    id && telegramAccountId && telegramPeerId,
  );
  const loading = isTelegramConversation && status.conversationId !== id;
  const loadingOlder = status.conversationId === id && status.loadingOlder;
  const hasOlder = status.conversationId === id && status.hasOlder;
  const error = status.conversationId === id ? status.error : "";

  useEffect(() => {
    if (!id || !telegramAccountId || !telegramPeerId) {
      return;
    }

    let active = true;
    void getTelegramMessages(telegramAccountId, telegramPeerId, PAGE_SIZE)
      .then((page) => {
        if (!active) return;
        const loaded = page
          .slice()
          .sort((a, b) => a.date - b.date)
          .map(
            (message) =>
              ({
                id: String(message.id),
                from: message.outgoing ? "agent" : "fan",
                text: message.text,
                at: message.date * 1_000,
                telegramMediaType: message.mediaType,
                telegramMediaMimeType: message.mediaMimeType,
                telegramAccountId,
                telegramPeerId,
                isTelegramNotification: message.isNotification,
                telegramNotificationText: message.notificationText ?? undefined,
              }) as Message,
          );
        set((state) => ({
          ...state,
          conversations: state.conversations.map((item) =>
            item.id === id ? { ...item, messages: loaded } : item,
          ),
        }));
        setStatus({
          conversationId: id,
          loadingOlder: false,
          hasOlder: page.length === PAGE_SIZE,
          error: "",
        });
      })
      .catch((failure: unknown) => {
        if (active) {
          setStatus({
            conversationId: id,
            loadingOlder: false,
            hasOlder: false,
            error:
              failure instanceof Error
                ? failure.message
                : "Impossible de charger les messages Telegram.",
          });
        }
      });

    return () => {
      active = false;
    };
  }, [id, telegramAccountId, telegramPeerId, set]);

  const loadOlder = useCallback(async () => {
    const oldestId = messages[0]?.id;
    if (
      !id ||
      !telegramAccountId ||
      !telegramPeerId ||
      !oldestId ||
      loadingOlder ||
      !hasOlder
    )
      return;

    setStatus((current) => ({
      ...current,
      conversationId: id,
      loadingOlder: true,
      error: "",
    }));
    try {
      const page = await getTelegramMessages(
        telegramAccountId,
        telegramPeerId,
        PAGE_SIZE,
        Number(oldestId),
      );
      const older = page
        .slice()
        .sort((a, b) => a.date - b.date)
        .map(
          (message) =>
            ({
              id: String(message.id),
              from: message.outgoing ? "agent" : "fan",
              text: message.text,
              at: message.date * 1_000,
              telegramMediaType: message.mediaType,
              telegramMediaMimeType: message.mediaMimeType,
              telegramAccountId,
              telegramPeerId,
              isTelegramNotification: message.isNotification,
              telegramNotificationText: message.notificationText ?? undefined,
            }) as Message,
        );
      set((state) => ({
        ...state,
        conversations: state.conversations.map((item) => {
          if (item.id !== id) return item;
          const known = new Set(item.messages.map((message) => message.id));
          return {
            ...item,
            messages: [
              ...older.filter((message) => !known.has(message.id)),
              ...item.messages,
            ],
          };
        }),
      }));
      setStatus((current) => ({
        ...current,
        conversationId: id,
        loadingOlder: false,
        hasOlder: page.length === PAGE_SIZE,
      }));
    } catch (failure) {
      setStatus((current) => ({
        ...current,
        conversationId: id,
        loadingOlder: false,
        error:
          failure instanceof Error
            ? failure.message
            : "Impossible de charger les anciens messages Telegram.",
      }));
    } finally {
      setStatus((current) =>
        current.conversationId === id
          ? { ...current, loadingOlder: false }
          : current,
      );
    }
  }, [
    id,
    telegramAccountId,
    telegramPeerId,
    hasOlder,
    loadingOlder,
    messages,
    set,
  ]);

  return { loading, loadingOlder, hasOlder, error, loadOlder };
}
