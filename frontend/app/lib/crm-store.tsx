"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  getCurrentUser,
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
    if (!authUser) return;
    const next = adoptDemoOwner(stateRef.current, authUser.id);
    stateRef.current = next;
    setState(next);
  }, [authUser?.id]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const set = (fn: (current: State) => State) => {
    try {
      const next = fn(stateRef.current);
      stateRef.current = { ...next, userId: authUser?.id ?? DEMO_ADMIN_ID };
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
  };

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
