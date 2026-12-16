"use client";

import {
  useCallback,
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getCurrentUser,
  getTelegramAccounts,
  getTelegramDialogs,
  signIn,
  signOut,
  type AccountRole,
  type AuthUser,
} from "./auth";
import { emptyState, type Member, type State } from "./crm-types";
import { DEMO_ADMIN_ID, adoptDemoOwner, buildDemoState } from "./demo-data";

export type {
  Conversation,
  MediaAsset,
  Member,
  Message,
  ModelProfile,
  Role,
  Sale,
  Script,
  State,
} from "./crm-types";

export const PACKS = [
  { price: 5, label: "Photo" },
  { price: 8, label: "Teasing" },
  { price: 20, label: "Vidéo 3min" },
  { price: 25, label: "Pack chaud" },
  { price: 40, label: "Bundle" },
  { price: 60, label: "Custom 10min" },
  { price: 120, label: "VIP mois" },
  { price: 250, label: "Call privé" },
];

type Ctx = State & {
  me?: Member;
  authRole?: AccountRole;
  userId?: string;
  authLoading: boolean;
  login: (username: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  set: (fn: (s: State) => State) => void;
  hydrated: boolean;
  saving: boolean;
  error: string;
  refresh: () => Promise<void>;
  refreshTelegram: () => void;
};

const C = createContext<Ctx | null>(null);

export function CrmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(emptyState);
  const stateRef = useRef(state);
  const [hydrated] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [telegramRefresh, setTelegramRefresh] = useState(0);
  const authenticatedUserId = authUser?.id;
  const refreshTelegram = useCallback(
    () => setTelegramRefresh((value) => value + 1),
    [],
  );

  useEffect(() => {
    const next = buildDemoState();
    stateRef.current = next;
    const frame = window.requestAnimationFrame(() => setState(next));
    return () => window.cancelAnimationFrame(frame);
  }, []);

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then((user) => {
        if (active) setAuthUser(user);
      })
      .catch(() => {
        if (active) setAuthUser(null);
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  // Données de démo : rattache la file et les scripts de l'admin fictif
  // à l'utilisateur réellement connecté.
  useEffect(() => {
    if (!authenticatedUserId) return;
    const next = adoptDemoOwner(stateRef.current, authenticatedUserId);
    stateRef.current = next;
    setState(next);
  }, [authenticatedUserId]);

  useEffect(() => {
    window.addEventListener("telegram-accounts-updated", refreshTelegram);
    return () =>
      window.removeEventListener("telegram-accounts-updated", refreshTelegram);
  }, [refreshTelegram]);

  useEffect(() => {
    if (!authenticatedUserId) return;
    const interval = window.setInterval(refreshTelegram, 30_000);
    return () => window.clearInterval(interval);
  }, [authenticatedUserId, refreshTelegram]);

  useEffect(() => {
    if (!authenticatedUserId) return;
    let active = true;
    void (async () => {
      try {
        const accounts = await getTelegramAccounts();
        const configuredAccounts = accounts.filter((account) => account.modelId);
        const dialogResults = await Promise.allSettled(
          configuredAccounts.map(async (account) => ({
            account,
            dialogs: await getTelegramDialogs(account.id),
          })),
        );
        const groups = dialogResults.flatMap((result) =>
          result.status === "fulfilled" ? [result.value] : [],
        );
        if (!active || !accounts.length) return;
        const failedCount = dialogResults.filter(
          (result) => result.status === "rejected",
        ).length;
        if (failedCount) {
          setError(
            `${failedCount} compte${failedCount > 1 ? "s" : ""} Telegram n’a pas pu être actualisé. Vérifiez sa session et son modèle.`,
          );
        } else {
          setError("");
        }
        const prior = stateRef.current.conversations;
        const conversations = groups.flatMap(({ account, dialogs }) =>
          dialogs.map((dialog) => {
            const id = `${account.id}:${dialog.peerId}`;
            const existing = prior.find((item) => item.id === id);
            const latestMessage = dialog.lastMessage
              ? {
                  id: String(dialog.lastMessage.id),
                  from: dialog.lastMessage.outgoing
                    ? ("agent" as const)
                    : ("fan" as const),
                  text: dialog.lastMessage.text,
                  at: dialog.lastMessage.date * 1_000,
                }
              : undefined;
            return {
              id,
              fan: dialog.title,
              unread: dialog.unreadCount,
              payer: false,
              isNew: !existing,
              inQueue: existing?.inQueue ?? false,
              assignedTo: existing?.assignedTo,
              modelId: account.modelId ?? "",
              spent: 0,
              telegramAccountId: account.id,
              telegramPeerId: dialog.peerId,
              messages: latestMessage
                ? existing?.messages.some((message) => message.id === latestMessage.id)
                  ? existing.messages
                  : [...(existing?.messages ?? []), latestMessage]
                : (existing?.messages ?? []),
            };
          }),
        );
        const remoteModels = accounts.flatMap((account) =>
          account.model
            ? [{
                id: account.model.id,
                name: account.model.name,
                description: account.model.description ?? undefined,
              }]
            : [],
        );
        const next = {
          ...stateRef.current,
          conversations,
          models: [
            ...stateRef.current.models.filter(
              (model) => !remoteModels.some((remote) => remote.id === model.id),
            ),
            ...remoteModels,
          ],
        };
        stateRef.current = next;
        setState(next);
      } catch {
        // Les données de démonstration restent disponibles si Telegram est indisponible.
      }
    })();
    return () => {
      active = false;
    };
  }, [authenticatedUserId, telegramRefresh]);

  const login = async (username: string, password: string) => {
    const user = await signIn(username, password);
    setAuthUser(user);
  };

  const logout = async () => {
    try {
      await signOut();
    } finally {
      setAuthUser(null);
    }
  };

  const refresh = async () => setState({ ...stateRef.current });

  const set = useCallback((fn: (current: State) => State) => {
    try {
      const next = fn(stateRef.current);
      stateRef.current = { ...next, userId: authenticatedUserId ?? DEMO_ADMIN_ID };
      setState(stateRef.current);
      setSaving(true);
      window.setTimeout(() => setSaving(false), 350);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Les données sont invalides.",
      );
    }
  }, [authenticatedUserId]);

  const me: Member | undefined = authUser
    ? {
        id: authUser.id,
        name: authUser.name ?? authUser.email ?? "Utilisateur",
        login: authUser.username,
        role:
          authUser.role === "SUPER_ADMIN" ||
          authUser.role === "ADMIN" ||
          authUser.role === "MANAGER"
            ? "admin"
            : "agent",
        active: true,
      }
    : undefined;

  return (
    <C.Provider
      value={{
        ...state,
        me,
        authRole: authUser?.role,
        userId: me?.id,
        authLoading,
        login,
        logout,
        set,
        hydrated,
        saving,
        error,
        refresh,
        refreshTelegram,
      }}
    >
      {children}
    </C.Provider>
  );
}

export function useCrm() {
  const context = useContext(C);
  if (!context) throw new Error("CrmProvider missing");
  return context;
}

export const uid = () => crypto.randomUUID();
export const EMOJIS =
  "🔥😘😈💦😍🥵❤️🙈😀😂😊😉🥰😋😜😏🥺😩😭💋👄💙💜🖤💯🍑💕🤩".match(
    /\p{Extended_Pictographic}\uFE0F?/gu,
  ) ?? [];
