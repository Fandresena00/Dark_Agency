"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getCreatorModels,
  getCurrentUser,
  getTelegramAccounts,
  getTelegramDialogs,
  getTelegramQueue,
  getWorkspaceInvoices,
  getWorkspaceMedia,
  getWorkspacePayouts,
  getWorkspaceSales,
  getWorkspaceScripts,
  getWorkspaceTeam,
  getWorkspaceWallet,
  signIn,
  signOut,
  type AccountRole,
  type AuthUser,
  type TelegramQueueEntry,
} from "./auth";
import { emptyState, type Member, type State } from "./crm-types";

export type {
  Conversation,
  Invoice,
  MediaAsset,
  Member,
  Message,
  ModelProfile,
  Payout,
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
  error: string;
  refresh: () => Promise<void>;
  refreshQueue: () => Promise<void>;
  refreshTelegram: () => Promise<void>;
};

const C = createContext<Ctx | null>(null);

function mergeQueueAssignments(
  state: State,
  entries: TelegramQueueEntry[],
): State {
  const assignments = new Map(
    entries.map((entry) => [
      `telegram:${entry.socialMediaId}:${entry.peerId}`,
      entry,
    ]),
  );
  const owners = new Map(state.members.map((member) => [member.id, member]));
  for (const entry of entries) {
    owners.set(entry.user.id, {
      id: entry.user.id,
      name: entry.user.name ?? entry.user.username,
      login: entry.user.username,
      role: ["SUPER_ADMIN", "ADMIN", "MANAGER"].includes(entry.user.role)
        ? "admin"
        : "agent",
      active: true,
      accountRole: entry.user.role,
    });
  }
  return {
    ...state,
    members: [...owners.values()],
    conversations: state.conversations.map((conversation) => {
      if (!conversation.telegramAccountId || !conversation.telegramPeerId) {
        return conversation;
      }
      const assignment = assignments.get(conversation.id);
      return {
        ...conversation,
        inQueue: Boolean(assignment),
        assignedTo: assignment?.userId,
        queueEntryId: assignment?.id,
        isPinned: assignment?.isPinned ?? false,
      };
    }),
  };
}

export function CrmProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<State>(emptyState);
  const stateRef = useRef(state);
  const [hydrated] = useState(true);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    void getCurrentUser()
      .then((user) => {
        if (active) {
          setAuthUser(user);
        }
      })
      .catch(() => {
        if (active) {
          setAuthUser(null);
        }
      })
      .finally(() => {
        if (active) setAuthLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!authUser) return;
    const member: Member = {
      id: authUser.id,
      name: authUser.name ?? authUser.email ?? "Utilisateur",
      login: authUser.username,
      role: ["SUPER_ADMIN", "ADMIN", "MANAGER"].includes(authUser.role)
        ? "admin"
        : "agent",
      active: true,
      accountRole: authUser.role,
    };
    const next = {
      ...stateRef.current,
      members: [
        member,
        ...stateRef.current.members.filter((entry) => entry.id !== member.id),
      ],
    };
    stateRef.current = next;
    setState(next);
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    let active = true;
    void Promise.all([
      getWorkspaceTeam(),
      getWorkspaceScripts(),
      getWorkspaceSales(),
      getWorkspaceWallet(),
      getWorkspacePayouts(),
      getWorkspaceInvoices(),
      getWorkspaceMedia(),
    ])
      .then(([team, scripts, sales, wallet, payouts, invoices, media]) => {
        if (!active) return;
        const members: Member[] = team.map((user) => ({
          id: user.id,
          name: user.name ?? user.username,
          login: user.username,
          role: user.role === "MANAGER" ? "admin" : "agent",
          active: user.isActive,
          accountRole: user.role,
          walletAddress: user.walletAddress ?? undefined,
          walletCurrency: user.walletCurrency,
          autoWithdraw: user.autoWithdraw,
        }));
        const knownIds = new Set(members.map((member) => member.id));
        if (!knownIds.has(authUser.id)) {
          members.push({
            id: authUser.id,
            name: authUser.name ?? authUser.email ?? "Utilisateur",
            login: authUser.username,
            role: ["SUPER_ADMIN", "ADMIN", "MANAGER"].includes(authUser.role)
              ? "admin"
              : "agent",
            active: true,
            accountRole: authUser.role,
            walletAddress: wallet.walletAddress ?? undefined,
            walletCurrency: wallet.walletCurrency,
            autoWithdraw: wallet.autoWithdraw,
          });
          knownIds.add(authUser.id);
        }
        const workspaceSales = sales.map((sale) => ({
          ...sale,
          fanProfileUrl: sale.fanProfileUrl ?? undefined,
          mediaId: sale.mediaId ?? undefined,
          modelId: sale.modelId ?? undefined,
        }));
        for (const sale of workspaceSales) {
          if (knownIds.has(sale.agentId)) continue;
          knownIds.add(sale.agentId);
          members.push({
            id: sale.agentId,
            name: sale.agentName,
            login: sale.agentUsername,
            role: "agent",
            active: false,
            accountRole: sale.agentRole,
          });
        }
        const next: State = {
          ...stateRef.current,
          members: [
            ...members,
            ...stateRef.current.members.filter(
              (member) => !knownIds.has(member.id),
            ),
          ],
          scripts: scripts.map((script) => ({
            ...script,
            scope: script.scope === "GLOBAL" ? "global" : "personal",
          })),
          sales: workspaceSales,
          payouts: payouts.map((payout) => ({
            ...payout,
            network: "Solana" as const,
            txHash: payout.txHash ?? undefined,
          })),
          invoices: invoices.map((invoice) => ({
            ...invoice,
            address: invoice.address ?? undefined,
          })),
          media: media.map((asset) => ({
            ...asset,
            url: asset.url.startsWith("http")
              ? asset.url
              : `${(process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:3001").replace(/\/$/, "")}${asset.url}`,
          })),
        };
        stateRef.current = next;
        setState(next);
      })
      .catch((failure: unknown) => {
        if (active) {
          setError(
            failure instanceof Error
              ? failure.message
              : "Impossible de charger les données de l’équipe.",
          );
        }
      });
    return () => {
      active = false;
    };
  }, [authUser]);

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

  const refreshQueue = useCallback(async () => {
    if (!authUser?.id) return;
    try {
      const entries = await getTelegramQueue();
      const next = mergeQueueAssignments(stateRef.current, entries);
      stateRef.current = next;
      setState(next);
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Impossible de récupérer Ma file.",
      );
    }
  }, [authUser]);

  const refreshTelegram = useCallback(async () => {
    if (!authUser?.id) return;
    try {
      const [accounts, queueEntries, models] = await Promise.all([
        getTelegramAccounts(),
        getTelegramQueue(),
        getCreatorModels(),
      ]);
      const dialogResults = await Promise.allSettled(
        accounts.map(async (account) => {
          const dialogs = await getTelegramDialogs(account.id);
          return dialogs.map((dialog) => ({
            id: `telegram:${account.id}:${dialog.peerId}`,
            conversationId: dialog.conversationId ?? undefined,
            profilePhotoUrl: dialog.profilePhotoUrl ?? undefined,
            telegramAccountId: account.id,
            telegramPeerId: dialog.peerId,
            model: account.model,
            fan: dialog.title,
            unread: dialog.unreadCount,
            payer: false,
            isNew: false,
            inQueue: false,
            modelId: account.modelId ?? "",
            spent: 0,
            messages: dialog.lastMessage
              ? [
                  {
                    id: String(dialog.lastMessage.id),
                    from: dialog.lastMessage.outgoing ? "agent" : "fan",
                    text: dialog.lastMessage.text,
                    at: dialog.lastMessage.date * 1_000,
                    telegramMediaType: dialog.lastMessage.mediaType,
                    telegramMediaMimeType: dialog.lastMessage.mediaMimeType,
                    telegramAccountId: account.id,
                    telegramPeerId: dialog.peerId,
                    isTelegramNotification: dialog.lastMessage.isNotification,
                    telegramNotificationText:
                      dialog.lastMessage.notificationText ?? undefined,
                  } as const,
                ]
              : [],
          }));
        }),
      );
      const failedAccounts: string[] = [];
      const synced = dialogResults.flatMap((result, index) => {
        if (result.status === "fulfilled") return result.value;
        failedAccounts.push(
          accounts[index]?.displayName ??
            accounts[index]?.phoneNumber ??
            "un compte Telegram",
        );
        return [];
      });
      const previous = new Map(
        stateRef.current.conversations.map((conversation) => [
          conversation.id,
          conversation,
        ]),
      );
      const incoming = synced.flat().map((conversation) => {
        const existing = previous.get(conversation.id);
        if (!existing) return conversation;
        const latestMessage = conversation.messages[0];
        const messages = existing.messages.length
          ? latestMessage
            ? [
                ...existing.messages.filter(
                  (message) => message.id !== latestMessage.id,
                ),
                latestMessage,
              ].sort((a, b) => a.at - b.at)
            : existing.messages
          : conversation.messages;
        return {
          ...conversation,
          spent: existing.spent,
          messages,
        };
      });
      const incomingIds = new Set(
        incoming.map((conversation) => conversation.id),
      );
      const next = mergeQueueAssignments(
        {
          ...stateRef.current,
          models,
          conversations: [
            ...incoming,
            ...stateRef.current.conversations.filter(
              (conversation) =>
                !conversation.telegramAccountId ||
                !incomingIds.has(conversation.id),
            ),
          ],
        },
        queueEntries,
      );
      stateRef.current = next;
      setState(next);
      setError(
        failedAccounts.length
          ? `Connexion impossible pour ${failedAccounts.join(", ")}. Vérifie le réseau Telegram puis actualise.`
          : "",
      );
    } catch (failure) {
      setError(
        failure instanceof Error
          ? failure.message
          : "Impossible de récupérer les discussions Telegram.",
      );
    }
  }, [authUser]);

  useEffect(() => {
    if (!authUser) return;
    void refreshTelegram();
    window.addEventListener("telegram-accounts-updated", refreshTelegram);
    return () =>
      window.removeEventListener("telegram-accounts-updated", refreshTelegram);
  }, [authUser, refreshTelegram]);

  const set = useCallback(
    (fn: (current: State) => State) => {
      try {
        const next = fn(stateRef.current);
        stateRef.current = { ...next, userId: authUser?.id };
        setState(stateRef.current);
      } catch (failure) {
        setError(
          failure instanceof Error
            ? failure.message
            : "Les données sont invalides.",
        );
      }
    },
    [authUser],
  );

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
        accountRole: authUser.role,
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
        error,
        refresh,
        refreshQueue,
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
